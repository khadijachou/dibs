// Chip in to a friend's goal (v2.2 Together, part 1), the app side. The owner turns on "Friends can chip in" for one
// saving goal; that publishes a small per-goal record (ref + the owner's address + pct) so accepted friends see a Chip
// in button and can pay the owner's wallet directly on chain (lib/nimiq.js sendChipIn / readTx). The chain and the shop
// are the truth: both phones verify the transaction themselves (checkChipTx) before anything is shown, counted or added.
//
// This module holds:
//   - the pure rules (newRef, chipData, checkChipTx, chipEligible)
//   - the phone storage (spec section 7: dibs.chip.goals / inbox / pending / sent), all guarded
//   - the Friends API client (signed, through lib/friends.js request)
//   - the owner lifecycle (publish / delete a record as a goal's eligibility or pct changes), the receive path, and the
//     friend's send flow
//
// Privacy: the only address kept here is the OWNER's own receiving address: inside the owner's record body on its way to
// the server, and on the friend's phone in dibs.chip.pending (as `recipient`) while that one send is in flight, so a
// recheck can verify the exact address paid. No friend address is ever stored (the owner checks against its own addresses,
// sender: null), and no address goes into the inbox, the moment, stats, diagnostics or a log. No gift code, PIN or email.
import { toLuna } from './config.js'
import { isSavingGoal, progress, getGoal, listGoals } from './goals.js'
import { giftOf, giftCardValue } from './gifts.js'
import { request } from './friends.js'
import { sendChipIn, readTx, getAccount, sharedAccounts, describeError, listStakerTransactions } from './nimiq.js'
import { enqueueMoment } from './dibMoments.js'
import { recordChipDay } from './xp.js'
import { track } from './stats.js'

export const REF_RE = /^[0-9a-z]{8}$/
export const HASH_RE = /^[0-9a-f]{64}$/ // a transaction hash (lowercased before the test)
const DAY_MS = 24 * 60 * 60 * 1000 // give up on a hash-less unknown outcome after this long
const REF_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789' // [0-9a-z], 36 symbols

// A send can resolve to a hash string or, per the SDK types, to an ErrorResponse value instead of throwing. Normalize the
// result the way the app already does (lib/history.js txHash) and keep only a real 64-hex hash; anything else is ''.
const normHash = (result) => {
  const h = (typeof result === 'string' ? result : result?.hash || result?.transactionHash || '') || ''
  const low = String(h).toLowerCase()
  return HASH_RE.test(low) ? low : ''
}

// A basic transaction's data as text: a node returns recipientData as hex, so decode even-length hex to a UTF-8 string;
// anything else is returned as-is. Used by findChipTx over the transaction list.
const decodeData = (d) => {
  const s = typeof d === 'string' ? d : ''
  if (s && s.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(s)) {
    try { const b = new Uint8Array(s.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16); return new TextDecoder().decode(b) } catch { /* not UTF-8 */ }
  }
  return s
}

// An 8-char record id from the device CSPRNG. Not the goal id: it is what rides in the on-chain tag, so it never leaks
// the goal. Modulo 36 is a hair biased, which does not matter for a non-secret label.
export function newRef() {
  const a = new Uint8Array(8)
  globalThis.crypto.getRandomValues(a)
  return Array.from(a, (b) => REF_ALPHABET[b % 36]).join('')
}

// The on-chain data for a chip-in: dibs:ci:<ref>. No personal data. Asserts the 64-byte basic-transaction data limit
// (always true for an 8-char ref: 16 bytes), so a bad ref can never produce an over-long tag.
export function chipData(ref) {
  const data = `dibs:ci:${ref}`
  if (new TextEncoder().encode(data).length > 64) throw new Error('chip data over 64 bytes')
  return data
}

// Compare two addresses the Nimiq way: whitespace removed, case-insensitive (the funded address is listed with spaces,
// a node may answer with or without them).
const sameAddr = (a, b) => String(a == null ? '' : a).replace(/\s+/g, '').toUpperCase() === String(b == null ? '' : b).replace(/\s+/g, '').toUpperCase()

// Does an on-chain transaction (from lib/nimiq.js readTx) match the chip-in it claims to be? True only when the payment
// executed and all four fields agree: recipient, amount (exactly, in luna), data (dibs:ci:<ref>), and sender. The sender
// check is skipped when `sender` is null: the owner side verifies a friend's payment without knowing the friend's address
// (recipient = one of the owner's own addresses, amount and data still must match). A refused or not-yet-seen tx is false.
export function checkChipTx(tx, { recipient, nim, ref, sender } = {}) {
  if (!tx || tx.status !== 'ok') return false
  if (!sameAddr(tx.recipient, recipient)) return false
  if (toLuna(tx.valueNim) !== toLuna(nim)) return false
  let expected
  try { expected = chipData(ref) } catch { return false }
  if (tx.data !== expected) return false
  if (sender != null && !sameAddr(tx.sender, sender)) return false
  return true
}

// Can this goal carry a chip-in record? A saving goal, under 100 %, not unlocking (status stays 'saving'), and not a
// Friends gift (a goal the owner is giving to a friend). pct is the goal's whole-percent progress, floored by the caller.
export function chipEligible(goal, pct) {
  if (!goal || !isSavingGoal(goal)) return false
  if (goal.status !== 'saving') return false
  if (!(Number(pct) < 100)) return false
  if (giftOf(goal.id)) return false
  return true
}

// The whole-percent progress a record carries (floored, 0..100): 99.6 % stays 99 (eligible), exactly full is 100.
export const pctOf = (goal) => Math.max(0, Math.min(100, Math.floor(progress(goal) * 100)))

// ---- storage (spec section 7), all guarded ------------------------------------------------------------------------
const K = {
  goals: 'dibs.chip.goals', // owner: { [goalId]: { ref, on } }
  inbox: 'dibs.chip.inbox', // owner: [{ ref, goalId, friendId, nim, hash, banner, message, at, added }]
  pending: 'dibs.chip.pending', // friend: { hash, ref, nim, banner, message, recipient, at, posted, confirmed } (one at a time)
  sent: 'dibs.chip.sent', // friend: { firstAt, total, days: { 'YYYY-MM-DD': n } } (for the badge and the daily XP)
}
const readJSON = (k, fb) => { try { const v = localStorage.getItem(k); return v == null ? fb : (JSON.parse(v) ?? fb) } catch { return fb } }
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }
const delKey = (k) => { try { localStorage.removeItem(k) } catch { /* private mode */ } }
const dayOf = (ms) => { const d = new Date(ms); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }

// -- owner records (dibs.chip.goals)
export const getChipGoals = () => { const v = readJSON(K.goals, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} }
export const chipRecFor = (goalId) => getChipGoals()[goalId] || null
export function setChipRec(goalId, rec) { const m = getChipGoals(); m[goalId] = { ...m[goalId], ...rec }; writeJSON(K.goals, m) }
export function removeChipRec(goalId) { const m = getChipGoals(); if (goalId in m) { delete m[goalId]; writeJSON(K.goals, m) } }
const goalIdForRef = (ref) => { for (const [goalId, rec] of Object.entries(getChipGoals())) if (rec?.ref === ref) return goalId; return null }

// -- owner inbox (dibs.chip.inbox), dedupe by hash
export const getInbox = () => { const v = readJSON(K.inbox, []); return Array.isArray(v) ? v : [] }
// Add one received chip-in. Deduped by hash: a hash already in the inbox is ignored (returns false), so a notice read
// twice is counted once. Returns true when it was added.
export function addInboxEntry(entry) {
  const list = getInbox()
  if (list.some((e) => e.hash === entry.hash)) return false
  list.push({ added: false, ...entry })
  writeJSON(K.inbox, list)
  return true
}
// Mark the inbox entry for a hash added to the goal (its NIM stops counting as waiting). Idempotent.
export function markInboxAdded(hash) {
  const list = getInbox()
  let changed = false
  for (const e of list) if (e.hash === hash && !e.added) { e.added = true; changed = true }
  if (changed) writeJSON(K.inbox, list)
}
// Drop inbox entries whose goal is gone (spec section 7). liveIds is the set of goal ids that still exist.
export function pruneInbox(liveIds) {
  const set = liveIds instanceof Set ? liveIds : new Set(liveIds || [])
  const list = getInbox()
  const kept = list.filter((e) => set.has(e.goalId))
  if (kept.length !== list.length) writeJSON(K.inbox, kept)
}
// Waiting NIM for a goal: the sum of its inbox entries not yet added.
export function waitingNim(goalId) {
  return getInbox().filter((e) => e.goalId === goalId && !e.added).reduce((s, e) => s + (Number(e.nim) || 0), 0)
}

// -- friend pending (dibs.chip.pending), one at a time
export const getChipPending = () => readJSON(K.pending, null)
export const setChipPending = (p) => writeJSON(K.pending, p)
export const clearChipPending = () => delKey(K.pending)

// -- friend sent (dibs.chip.sent): the badge count and the per-day marks the daily XP reads
const readSent = () => { const v = readJSON(K.sent, null); return v && typeof v === 'object' ? v : { firstAt: null, total: 0, days: {} } }
export function recordChipSent(now = Date.now()) {
  const s = readSent()
  const day = dayOf(now)
  s.total = (Number(s.total) || 0) + 1
  if (!s.firstAt) s.firstAt = new Date(now).toISOString()
  s.days = s.days && typeof s.days === 'object' ? s.days : {}
  s.days[day] = (Number(s.days[day]) || 0) + 1
  writeJSON(K.sent, s)
  recordChipDay(day) // feed the once-a-day chip XP (lib/xp.js); it nudges the XP readers
}
export const chipSentCount = () => Number(readSent().total) || 0
export const chipSentFirstAt = () => readSent().firstAt || null

// Clear every chip-in key. Called by Friends off / delete profile (the server dropped the records and notices).
export function clearChipAll() { for (const k of Object.values(K)) delKey(k) }

// ---- Friends API client (all signed, through lib/friends.js request) ---------------------------------------------
const mine = (ref) => `/v1/me/chip/${encodeURIComponent(ref)}`
// Owner: create or update the record for a ref. body = { goalId, brandKey, value, pct, address }.
export const putChip = (ref, body) => request('PUT', mine(ref), body)
// Owner: delete the record at once.
export const deleteChip = (ref) => request('DELETE', mine(ref))
// Friend: read the record (address included). A missing record, or not-a-friend, is a 404 (caller reads that as "off").
export const getChip = (ref) => request('GET', `/v1/chip/${encodeURIComponent(ref)}`)
// Friend: post the sent notice after the chain confirmed it. body = { hash, nim, banner?, message? }.
export const postChipSent = (ref, body) => request('POST', `/v1/chip/${encodeURIComponent(ref)}/sent`, body)
// Owner: mark a chip-in notice seen (the server deletes it). Idempotent.
export const markChipSeen = (hash) => request('POST', `/v1/me/chip-ins/${encodeURIComponent(hash)}/seen`)
// Owner: the pending chip-in notices (carried on /v1/me, like gifts).
export const fetchChipIns = () => request('GET', '/v1/me').then((r) => (Array.isArray(r?.chipIns) ? r.chipIns : []))

// ---- owner lifecycle: keep the server record in step with the goal ----------------------------------------------
// The record body for a goal: the goal id, its brand, its card value (same shape the Friends server accepts, '' for a
// plan card), the whole-percent progress, and the owner's receiving address.
const chipBody = (goal, address) => ({ goalId: goal.id, brandKey: goal.brandKey || '', value: giftCardValue(goal.itemDetail), pct: pctOf(goal), address: String(address).replace(/\s+/g, '').toUpperCase() })

// The owner's receiving address: the funded (spendable) account, so what a friend sends is ready to stake when the owner
// taps Add. It can rotate, so the record is republished on every sync and the friend reads it only at tap time.
async function receivingAddress() { try { return await getAccount() } catch { return null } }

// The external calls each flow makes, injectable so the tests drive the records and the chain without a server or a
// wallet. The defaults are the real API client and wallet reads above.
const DEPS = { putChip, deleteChip, getChip, postChipSent, markChipSeen, sendChipIn, readTx, getAccount, receivingAddress, ownAddresses, listStakerTransactions }

// Turn the switch on or off for a goal. On: publish a record (a new ref or the kept one) and remember it locally; the
// PUT throws on failure so nothing is stored on a refusal. Off: delete the record and forget it. Returns the ref (on) or
// null (off / not eligible). The UI (59c) calls this from the switch.
export async function setChipSwitch(goalId, address, on, deps = DEPS) {
  if (!on) {
    const rec = chipRecFor(goalId)
    if (rec?.ref) { try { await deps.deleteChip(rec.ref) } catch { /* the sync will retry; forget it locally either way */ } }
    removeChipRec(goalId)
    return null
  }
  const goal = getGoal(address, goalId)
  if (!goal || !chipEligible(goal, pctOf(goal))) return null
  const addr = await deps.receivingAddress()
  if (!addr) throw new Error('No receiving address')
  const ref = chipRecFor(goalId)?.ref || newRef()
  await deps.putChip(ref, chipBody(goal, addr))
  setChipRec(goalId, { ref, on: true })
  return ref
}

// Keep every live record in step: republish the ones still eligible (pct up to date), delete the ones that are not
// (100 %, unlocking, gone, or a gift) at once, and drop inbox entries whose goal is gone. Called from the same place
// goals are saved (App.jsx dibs:goals handler) and on app open, so no screen can forget it. Quiet: never throws.
export async function syncChipRecords(address, deps = DEPS) {
  const goals = listGoals(address)
  const live = new Set(goals.map((g) => g.id))
  pruneInbox(live)
  const recs = getChipGoals()
  const addr = await deps.receivingAddress()
  for (const [goalId, rec] of Object.entries(recs)) {
    if (!rec?.on || !rec.ref) continue
    const goal = goals.find((g) => g.id === goalId)
    if (!goal || !chipEligible(goal, pctOf(goal))) {
      try { await deps.deleteChip(rec.ref) } catch { /* retry next sync */ }
      removeChipRec(goalId)
      continue
    }
    if (addr) { try { await deps.putChip(rec.ref, chipBody(goal, addr)) } catch { /* retry next sync */ } }
  }
}

// ---- owner receiving: read the chain for each relayed notice, show only what checks out ---------------------------
async function ownAddresses() {
  const rest = sharedAccounts()
  try { const a = await getAccount(); return [a, ...rest.filter((x) => !sameAddr(x, a))] } catch { return rest }
}

// For each relayed notice, read the transaction from the chain and verify it against the owner's own addresses (sender
// unknown). Valid: add to the inbox once, queue the cp_moment Dib moment once, leave a History row (the inbox entry).
// Invalid: drop silently. A not-yet-seen tx is left for the next open (not marked seen); a definite outcome is marked
// seen either way. Never throws.
export async function receiveChipIns(notices, deps = DEPS) {
  if (!Array.isArray(notices) || !notices.length) return
  const owns = await deps.ownAddresses()
  for (const n of notices) {
    try {
      const tx = await deps.readTx(n.hash)
      if (tx.status === 'unknown') continue // not on the chain yet: try again next open, do not mark seen
      const goalId = goalIdForRef(n.ref)
      const valid = goalId && owns.some((a) => checkChipTx(tx, { recipient: a, nim: n.nim, ref: n.ref, sender: null }))
      if (valid) {
        const added = addInboxEntry({ ref: n.ref, goalId, friendId: n.friendId, nim: n.nim, hash: n.hash, banner: n.banner || '', message: n.message || '', at: n.sentAt })
        if (added) enqueueMoment('cp_moment', { goalId, amount: n.nim, from: n.friendId })
      }
      try { await deps.markChipSeen(n.hash) } catch { /* the server drops it on its own TTL too */ }
    } catch { /* unreadable: leave the notice for the next open */ }
  }
}

// The owner tapped Add to {brand} and the deposit confirmed: mark the inbox entry added (its NIM stops waiting) and count
// an opted-in chip_in stat. Called from the deposit flow (lib/deposit.js confirmPending), so no screen can forget it.
export function chipAdded(hash) {
  if (!hash) return
  markInboxAdded(hash)
  track('chip_in', { action: 'added' }) // no amount, no ids
}

// ---- friend sending ---------------------------------------------------------------------------------------------
// The pending record is { hash, ref, nim, banner, message, recipient, at, posted, confirmed }: one chip-in in flight at a
// time. `recipient` is the owner's address actually paid, kept so a recheck verifies against it even if the owner's funded
// address has since rotated.
// `confirmed` flips true the moment the chain confirms it (XP and the badge are granted once, there); `posted` flips true
// once the notice reaches the server. Pending clears only when a definite outcome is reached: refused (clear at once) or
// done AND posted. A confirmed-but-unposted send stays pending so a later open posts it, without ever resending or
// re-granting. A hash-less unknown outcome (TRANSACTION_OUTCOME_UNKNOWN) stays pending until findChipTx locates the tx or
// 24 h passes.

// Turn a send error (thrown, or an ErrorResponse value) into a state. Unknown outcome: keep pending with no hash (never
// resend), show unseen. Anything else (cancelled, insufficient funds, ...): nothing we can confirm was sent, refused.
function onSendError(x, base) {
  if (describeError(x).type === 'TRANSACTION_OUTCOME_UNKNOWN') {
    setChipPending({ hash: null, ...base, at: Date.now(), posted: false, confirmed: false })
    return 'unseen'
  }
  return 'refused'
}

// Verify a pending chip-in on chain, confirm it (XP + badge once), post the notice, and clear pending by the rules above.
// Returns the sheet state. The recipient to verify against is the address actually paid (p.recipient), falling back to the
// record's address for old pending records; the sender is matched against ALL of the friend's own addresses (the funded
// one can rotate). `rec` may be null when p.recipient is set.
async function settlePending(p, rec, deps) {
  const recipient = p.recipient || rec?.address
  const owns = await deps.ownAddresses()
  const tx = await deps.readTx(p.hash)
  const ok = owns.some((a) => checkChipTx(tx, { recipient, nim: p.nim, ref: p.ref, sender: a }))
  if (!ok) {
    if (tx.status === 'unknown') { setChipPending(p); return 'unseen' } // not on the chain yet: keep pending
    clearChipPending(); return 'refused' // the chain refused it, or it does not match: a definite no
  }
  // Confirmed. Grant XP and the badge exactly once, at the first confirmation.
  if (!p.confirmed) { recordChipSent(); track('chip_in', { action: 'sent' }) } // no amount, no ids
  // Post the notice if it has not gone through yet. A 404 means the owner turned it off or deleted the goal: there is
  // nothing to post, but the chain confirmed the payment and the NIM is already theirs, so this is done, not pending.
  let posted = Boolean(p.posted)
  if (!posted) {
    try { await deps.postChipSent(p.ref, { hash: p.hash, nim: p.nim, banner: p.banner || '', message: p.message || '' }); posted = true }
    catch (e) { if (e?.status === 404) { clearChipPending(); return 'done' } posted = false }
  }
  if (posted) { clearChipPending(); return 'done' }
  setChipPending({ ...p, confirmed: true, posted: false }) // confirmed; the post retries on the next open
  return 'done'
}

// Send a chip-in. Returns a state the sheet (59c) shows: 'off' (owner turned it off), 'down' (Friends unreachable),
// 'checking' (a send is already pending), 'done' (confirmed on chain), 'unseen' (sent but not on the chain yet), or
// 'refused' (cancelled or the chain refused it). The payment is never sent twice: a pending record blocks a second send.
export async function chipIn({ friendId, ref, nim, banner = '', message = '' }, deps = DEPS) {
  if (getChipPending()) return 'checking' // one at a time: never a second send while one is in flight
  // 1. read the record (the address is fetched only now). 404 means the owner turned it off.
  let rec
  try { rec = await deps.getChip(ref) } catch (e) { return e?.status === 404 ? 'off' : 'down' }
  if (!rec?.address) return 'off'
  // 2. send on chain. The result may be a hash string or an ErrorResponse value; a non-hash is handled like a throw.
  // Store the address actually paid (recipient): the owner's funded address can rotate (syncChipRecords republishes it),
  // so a later recheck verifies against what was paid, never against a re-fetched record that may have moved on.
  const base = { ref, nim, banner, message, recipient: rec.address }
  let result
  try { result = await deps.sendChipIn({ recipient: rec.address, nim, ref }) } catch (e) { return onSendError(e, base) }
  const hash = normHash(result)
  if (!hash) return onSendError(result, base)
  // 3. save pending, then settle it (verify, confirm, post, clear).
  const p = { hash, ...base, at: Date.now(), posted: false, confirmed: false }
  setChipPending(p)
  return settlePending(p, rec, deps)
}

// Look for the chip-in's transaction on chain when the send gave no usable hash (an unknown outcome). Scans each of the
// friend's own addresses' recent transactions (the same getTransactionsByAddress listStakerTransactions uses) for an
// OUTGOING transaction carrying dibs:ci:<ref> on or after `sinceAt`. Returns its hash, or null. Never throws.
export async function findChipTx(ref, sinceAt = 0, deps = DEPS) {
  let expected
  try { expected = chipData(ref) } catch { return null }
  let owns = []
  try { owns = await deps.ownAddresses() } catch { return null }
  for (const a of owns) {
    let txs
    try { txs = await deps.listStakerTransactions(a) } catch { continue }
    for (const raw of (Array.isArray(txs) ? txs : [])) {
      const from = raw?.from || raw?.sender || raw?.fromAddress || ''
      if (!sameAddr(from, a)) continue // must be sent BY one of the friend's own addresses
      if (decodeData(raw?.recipientData) !== expected) continue
      const ts = Number(raw?.timestamp ?? raw?.time ?? 0)
      const at = ts > 0 && ts < 1e12 ? ts * 1000 : ts // seconds or ms, like lib/payouts.js normalizeTx
      if (sinceAt && at && at < sinceAt) continue
      const h = String(raw?.hash || raw?.transactionHash || '').toLowerCase()
      if (HASH_RE.test(h)) return h
    }
  }
  return null
}

// Recheck a pending chip-in: used by Check again (59c) and run quietly on app open. Finds the hash if the send left none,
// verifies on chain, posts the notice if it has not gone through, grants XP and the badge once, and clears pending by the
// rules above. Returns the sheet state ('done' | 'unseen' | 'refused' | 'off' | 'down'); 'done' with nothing pending.
export async function recheckChipPending(deps = DEPS) {
  const p = getChipPending()
  if (!p) return 'done'
  // 1. find the hash when the unknown outcome left none.
  let hash = p.hash
  if (!hash) {
    hash = await findChipTx(p.ref, p.at, deps)
    if (!hash) { if (Date.now() - (p.at || 0) > DAY_MS) { clearChipPending(); return 'refused' } return 'unseen' }
    setChipPending({ ...p, hash })
  }
  const cur = { ...getChipPending(), hash }
  // 2. verify against the address actually paid (p.recipient). The owner's funded address can rotate between the send and
  // this recheck, so a re-fetched record could no longer match the paid recipient. settlePending posts the notice and, if
  // the owner turned it off (post 404), still clears as done (the NIM is theirs, XP was granted at confirmation).
  if (cur.recipient) return settlePending(cur, null, deps)
  // 3. Old pending with no recipient (pre-fix record): fall back to the server record for the address. 404 = owner off.
  let rec
  try { rec = await deps.getChip(cur.ref) } catch (e) { if (e?.status === 404) { clearChipPending(); return 'off' } return 'down' }
  if (!rec?.address) { clearChipPending(); return 'off' }
  return settlePending(cur, rec, deps)
}
