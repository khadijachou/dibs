import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

function fakeStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }
}
beforeEach(() => { globalThis.localStorage = fakeStorage() })

const {
  newRef, chipData, checkChipTx, chipEligible, pctOf, REF_RE,
  getChipGoals, setChipRec, removeChipRec, chipRecFor,
  getInbox, addInboxEntry, markInboxAdded, pruneInbox, waitingNim,
  getChipPending, setChipPending, clearChipPending,
  recordChipSent, chipSentCount, chipSentFirstAt, clearChipAll,
  setChipSwitch, syncChipRecords, receiveChipIns, chipIn, chipAdded,
} = await import('./chipIn.js')
const { getChipDays, xpEvents, XP } = await import('./xp.js')

// A goal straight into the ledger (lib/goals.js reads dibs.goals), minimal shape for the chip-in rules.
const putGoals = (goals) => localStorage.setItem('dibs.goals', JSON.stringify(goals))
const goal = (over = {}) => ({ id: 'g1', status: 'saving', targetNim: 1000, deposits: [], brandKey: 'steam', itemDetail: '20 USD', ...over })
const dep = (nim) => ({ id: 'd' + nim, nim, tx: 't', at: new Date().toISOString() })

// ---- pure: newRef / chipData -------------------------------------------------------------------------------------
test('newRef is 8 chars of [0-9a-z]', () => {
  for (let i = 0; i < 50; i++) assert.ok(REF_RE.test(newRef()), 'ref must match REF_RE')
})

test('chipData is dibs:ci:<ref> and stays under 64 bytes', () => {
  assert.equal(chipData('abcd1234'), 'dibs:ci:abcd1234')
  assert.ok(new TextEncoder().encode(chipData(newRef())).length <= 64)
  // 16 bytes for an 8-char ref; the limit is only reached by an absurd ref.
  assert.throws(() => chipData('x'.repeat(60)))
})

// ---- pure: checkChipTx -------------------------------------------------------------------------------------------
const okTx = (over = {}) => ({ status: 'ok', recipient: 'NQ11 OWNER', sender: 'NQ22 FRIEND', valueNim: 1000, data: 'dibs:ci:abcd1234', ...over })
const want = { recipient: 'NQ11 OWNER', nim: 1000, ref: 'abcd1234', sender: 'NQ22 FRIEND' }

test('checkChipTx: all four match (spaces/case ignored on addresses)', () => {
  assert.equal(checkChipTx(okTx(), want), true)
  assert.equal(checkChipTx(okTx({ recipient: 'nq11owner' }), want), true) // whitespace + case
  assert.equal(checkChipTx(okTx({ sender: 'nq22 friend' }), want), true)
})

test('checkChipTx: each wrong field is rejected', () => {
  assert.equal(checkChipTx(okTx({ recipient: 'NQ99 OTHER' }), want), false, 'wrong recipient')
  assert.equal(checkChipTx(okTx({ valueNim: 999 }), want), false, 'wrong amount')
  assert.equal(checkChipTx(okTx({ data: 'dibs:ci:zzzzzzzz' }), want), false, 'wrong data (ref)')
  assert.equal(checkChipTx(okTx({ sender: 'NQ99 OTHER' }), want), false, 'wrong sender')
  assert.equal(checkChipTx(okTx({ status: 'refused' }), want), false, 'refused tx')
  assert.equal(checkChipTx(okTx({ status: 'unknown' }), want), false, 'not seen yet')
})

test('checkChipTx: null sender skips the sender check only', () => {
  const ownerSide = { recipient: 'NQ11 OWNER', nim: 1000, ref: 'abcd1234', sender: null }
  assert.equal(checkChipTx(okTx({ sender: 'anyone at all' }), ownerSide), true)
  // recipient, amount and data still must match with a null sender
  assert.equal(checkChipTx(okTx({ recipient: 'NQ99 OTHER' }), ownerSide), false)
  assert.equal(checkChipTx(okTx({ valueNim: 1 }), ownerSide), false)
  assert.equal(checkChipTx(okTx({ data: 'dibs:ci:nope0000' }), ownerSide), false)
})

// ---- pure: chipEligible ------------------------------------------------------------------------------------------
test('chipEligible: saving, under 100 %, not unlocking, not a gift', () => {
  assert.equal(chipEligible(goal(), 40), true)
  assert.equal(chipEligible(goal(), 100), false, '100 %')
  assert.equal(chipEligible(goal({ status: 'unlocking' }), 40), false, 'unlocking')
  assert.equal(chipEligible(goal({ status: 'ready' }), 40), false)
  assert.equal(chipEligible(goal({ kind: 'instant' }), 40), false, 'instant buy is not a saving goal')
  assert.equal(chipEligible(null, 40), false)
  // a Friends gift (a goal the owner is giving away)
  localStorage.setItem('dibs.friends.gifts', JSON.stringify({ g1: { friendId: 'f', brandKey: 'steam', state: 'claimed' } }))
  assert.equal(chipEligible(goal(), 40), false, 'gift goal')
})

test('pctOf floors progress and never exceeds 100', () => {
  assert.equal(pctOf(goal({ deposits: [dep(996)] })), 99) // 99.6 % stays eligible
  assert.equal(pctOf(goal({ deposits: [dep(1000)] })), 100)
  assert.equal(pctOf(goal({ deposits: [dep(2000)] })), 100)
})

// ---- storage: inbox dedupe ---------------------------------------------------------------------------------------
test('inbox dedupe by hash, added marking and waitingNim', () => {
  assert.equal(addInboxEntry({ ref: 'r1', goalId: 'g1', friendId: 'f1', nim: 500, hash: 'h1' }), true)
  assert.equal(addInboxEntry({ ref: 'r1', goalId: 'g1', friendId: 'f1', nim: 500, hash: 'h1' }), false, 'same hash ignored')
  assert.equal(addInboxEntry({ ref: 'r2', goalId: 'g1', friendId: 'f2', nim: 300, hash: 'h2' }), true)
  assert.equal(getInbox().length, 2)
  assert.equal(waitingNim('g1'), 800)
  markInboxAdded('h1')
  assert.equal(waitingNim('g1'), 300, 'an added entry stops counting as waiting')
  pruneInbox(new Set([])) // the goal is gone
  assert.equal(getInbox().length, 0)
})

// ---- storage: pending blocks a second send ---------------------------------------------------------------------
test('a pending hash blocks a second send (returns checking, never calls the wallet)', async () => {
  setChipPending({ hash: 'h1', ref: 'abcd1234', nim: 1000, at: 1 })
  let touched = false
  const deps = { getChip: async () => { touched = true; return {} }, sendChipIn: async () => { touched = true } }
  assert.equal(await chipIn({ friendId: 'f', ref: 'abcd1234', nim: 1000 }, deps), 'checking')
  assert.equal(touched, false, 'no wallet or server call while one is pending')
  clearChipPending()
  assert.equal(getChipPending(), null)
})

// ---- storage: sent count / XP once a day -----------------------------------------------------------------------
test('recordChipSent: counts for the badge and earns deposit XP once a day', () => {
  const d1 = new Date(2026, 11, 28, 9).getTime()
  const d1b = new Date(2026, 11, 28, 20).getTime() // same day
  const d2 = new Date(2026, 11, 29, 9).getTime()
  recordChipSent(d1)
  recordChipSent(d1b)
  recordChipSent(d2)
  assert.equal(chipSentCount(), 3, 'badge counter counts every chip-in')
  assert.ok(chipSentFirstAt(), 'first date is kept')
  // two chip-ins on day one, one on day two -> two XP-earning days, each worth one deposit
  const days = getChipDays()
  assert.equal(Object.keys(days).length, 2)
  const chipEvents = xpEvents({ chipDays: days }).filter((e) => e.kind === 'chip')
  assert.equal(chipEvents.length, 2, 'once a day, whatever the count')
  assert.deepEqual(chipEvents.map((e) => e.xp), [XP.deposit, XP.deposit])
})

// ---- owner lifecycle: the record follows the goal --------------------------------------------------------------
const recordingDeps = () => {
  const calls = { put: [], del: [] }
  return {
    calls,
    putChip: async (ref, body) => { calls.put.push({ ref, body }) },
    deleteChip: async (ref) => { calls.del.push(ref) },
    receivingAddress: async () => 'NQ11 OWNER',
  }
}

test('setChipSwitch on publishes and remembers; off deletes and forgets', async () => {
  putGoals([goal()])
  const deps = recordingDeps()
  const ref = await setChipSwitch('g1', 'NQ00', true, deps)
  assert.ok(REF_RE.test(ref))
  assert.equal(chipRecFor('g1').on, true)
  assert.equal(deps.calls.put.length, 1)
  assert.equal(deps.calls.put[0].body.pct, 0)
  assert.equal(deps.calls.put[0].body.value, '20 USD')
  assert.equal(deps.calls.put[0].body.address, 'NQ11OWNER')
  // off
  await setChipSwitch('g1', 'NQ00', false, deps)
  assert.equal(chipRecFor('g1'), null)
  assert.deepEqual(deps.calls.del, [ref])
})

test('setChipSwitch on an ineligible goal does nothing', async () => {
  putGoals([goal({ status: 'unlocking' })])
  const deps = recordingDeps()
  assert.equal(await setChipSwitch('g1', 'NQ00', true, deps), null)
  assert.equal(deps.calls.put.length, 0)
  assert.equal(chipRecFor('g1'), null)
})

// Each of: reached 100 %, started unlocking, was deleted, became a gift -> the sync deletes the record at once.
for (const [label, mutate] of [
  ['100 %', (g) => { g.deposits = [dep(1000)] }],
  ['unlocking', (g) => { g.status = 'unlocking' }],
  ['gift', () => localStorage.setItem('dibs.friends.gifts', JSON.stringify({ g1: { friendId: 'f', brandKey: 'steam', state: 'claimed' } }))],
]) {
  test(`syncChipRecords deletes the record when the goal is no longer eligible: ${label}`, async () => {
    const g = goal()
    mutate(g)
    putGoals([g])
    setChipRec('g1', { ref: 'abcd1234', on: true })
    const deps = recordingDeps()
    await syncChipRecords('NQ00', deps)
    assert.deepEqual(deps.calls.del, ['abcd1234'])
    assert.equal(deps.calls.put.length, 0)
    assert.equal(chipRecFor('g1'), null)
  })
}

test('syncChipRecords deletes the record when the goal is gone, and prunes its inbox', async () => {
  putGoals([]) // the goal was deleted
  setChipRec('g1', { ref: 'abcd1234', on: true })
  addInboxEntry({ ref: 'abcd1234', goalId: 'g1', friendId: 'f', nim: 100, hash: 'h1' })
  const deps = recordingDeps()
  await syncChipRecords('NQ00', deps)
  assert.deepEqual(deps.calls.del, ['abcd1234'])
  assert.equal(chipRecFor('g1'), null)
  assert.equal(getInbox().length, 0)
})

test('syncChipRecords keeps an eligible record and republishes its pct', async () => {
  putGoals([goal({ deposits: [dep(500)] })]) // 50 %
  setChipRec('g1', { ref: 'abcd1234', on: true })
  const deps = recordingDeps()
  await syncChipRecords('NQ00', deps)
  assert.equal(deps.calls.del.length, 0)
  assert.equal(deps.calls.put.length, 1)
  assert.equal(deps.calls.put[0].body.pct, 50)
  assert.equal(chipRecFor('g1').on, true)
})

// ---- owner receiving: only what checks out on chain -----------------------------------------------------------
const receiveDeps = (tx) => {
  const seen = []
  return { calls: { seen }, readTx: async () => tx, markChipSeen: async (h) => { seen.push(h) }, ownAddresses: async () => ['NQ11 OWNER'] }
}

test('receive: a valid notice is added once, queues the moment, and is marked seen', async () => {
  setChipRec('g1', { ref: 'abcd1234', on: true })
  const deps = receiveDeps(okTx())
  const notice = { ref: 'abcd1234', friendId: 'f1', hash: 'h1', nim: 1000, banner: 'party', message: 'hi', sentAt: '2026-12-28T00:00:00.000Z' }
  await receiveChipIns([notice], deps)
  assert.equal(getInbox().length, 1)
  assert.equal(getInbox()[0].goalId, 'g1')
  assert.deepEqual(deps.calls.seen, ['h1'])
  // a Dib moment was queued
  assert.ok(JSON.parse(localStorage.getItem('dibs.dibm.queue')).some((it) => it.m === 'cp_moment' && it.from === 'f1'))
  // receiving it again does not double-add (dedupe by hash)
  await receiveChipIns([notice], deps)
  assert.equal(getInbox().length, 1)
})

test('receive: a notice whose tx does not check out is dropped silently, still marked seen', async () => {
  setChipRec('g1', { ref: 'abcd1234', on: true })
  const deps = receiveDeps(okTx({ recipient: 'NQ99 SOMEONE ELSE' })) // wrong recipient
  await receiveChipIns([{ ref: 'abcd1234', friendId: 'f1', hash: 'h1', nim: 1000, sentAt: 'x' }], deps)
  assert.equal(getInbox().length, 0, 'nothing shown from the relay alone')
  assert.deepEqual(deps.calls.seen, ['h1'], 'still marked seen')
})

test('receive: a tx not yet on the chain is left for the next open (not marked seen)', async () => {
  setChipRec('g1', { ref: 'abcd1234', on: true })
  const deps = receiveDeps({ status: 'unknown', recipient: null, sender: null, valueNim: null, data: null })
  await receiveChipIns([{ ref: 'abcd1234', friendId: 'f1', hash: 'h1', nim: 1000, sentAt: 'x' }], deps)
  assert.equal(getInbox().length, 0)
  assert.deepEqual(deps.calls.seen, [], 'left for the next open')
})

// ---- owner add: marks the inbox entry added -------------------------------------------------------------------
test('chipAdded marks the inbox entry added (its NIM stops waiting)', () => {
  addInboxEntry({ ref: 'r1', goalId: 'g1', friendId: 'f1', nim: 500, hash: 'h1' })
  assert.equal(waitingNim('g1'), 500)
  chipAdded('h1')
  assert.equal(waitingNim('g1'), 0)
})

// ---- friend send: the happy path and the states ---------------------------------------------------------------
const sendDeps = (over = {}) => ({
  getChip: async () => ({ ref: 'abcd1234', address: 'NQ11 OWNER', pct: 10, brandKey: 'steam' }),
  sendChipIn: async () => 'h1',
  postChipSent: async () => ({ ok: true }),
  getAccount: async () => 'NQ22 FRIEND',
  readTx: async () => okTx(),
  ...over,
})

test('chipIn: confirmed on chain -> done, records the sent count and clears pending', async () => {
  const res = await chipIn({ friendId: 'f', ref: 'abcd1234', nim: 1000 }, sendDeps())
  assert.equal(res, 'done')
  assert.equal(chipSentCount(), 1)
  assert.equal(getChipPending(), null)
})

test('chipIn: 404 means the owner turned it off (nothing sent)', async () => {
  const notFound = Object.assign(new Error('nope'), { status: 404 })
  const res = await chipIn({ friendId: 'f', ref: 'abcd1234', nim: 1000 }, sendDeps({ getChip: async () => { throw notFound } }))
  assert.equal(res, 'off')
  assert.equal(getChipPending(), null)
})

test('chipIn: a server error before sending is down', async () => {
  const res = await chipIn({ friendId: 'f', ref: 'abcd1234', nim: 1000 }, sendDeps({ getChip: async () => { throw Object.assign(new Error('x'), { status: 500 }) } }))
  assert.equal(res, 'down')
})

test('chipIn: sent but not yet on the chain -> unseen, pending kept', async () => {
  const unseen = { status: 'unknown', recipient: null, sender: null, valueNim: null, data: null }
  const res = await chipIn({ friendId: 'f', ref: 'abcd1234', nim: 1000 }, sendDeps({ readTx: async () => unseen }))
  assert.equal(res, 'unseen')
  assert.equal(getChipPending().hash, 'h1', 'pending kept so it is never resent')
  assert.equal(chipSentCount(), 0, 'no XP or badge until it is confirmed')
})

test('clearChipAll removes every chip-in key', () => {
  setChipRec('g1', { ref: 'abcd1234', on: true })
  addInboxEntry({ ref: 'r1', goalId: 'g1', friendId: 'f', nim: 1, hash: 'h1' })
  setChipPending({ hash: 'h', ref: 'r', nim: 1, at: 1 })
  recordChipSent()
  clearChipAll()
  assert.deepEqual(getChipGoals(), {})
  assert.equal(getInbox().length, 0)
  assert.equal(getChipPending(), null)
  assert.equal(chipSentCount(), 0)
})
