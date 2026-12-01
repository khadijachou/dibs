import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startSwitch, finishSwitch } from './switchFlow.js'

const L = 100_000
const GARUDA = 'NQ15 HNAH YRVH DFVM YHAG BSXG 0QHK KA0Q XDR7'
const MINT = 'NQ53 M1NT S3JD TAGM CBTK 01PX YD3U B1DE GYHB'
const OUTSIDE = 'NQ07 0000 0000 0000 0000 0000 0000 0000 0000' // valid shape, not one of the five
const FROM = 66_000_000
const RELEASE = FROM + 43_200 + 1
const st = ({ active = 0, inactive = 0, retired = 0, from = 0, delegation = GARUDA } = {}) =>
  ({ balance: active * L, inactiveBalance: inactive * L, retiredBalance: retired * L, inactiveFrom: from || undefined, delegation })

// A fake chain + store. reads is a queue of staker reads (one per readStaker call); block fixed; outcome for txOutcome.
function harness({ reads, block, outcome = 'ok', goals = [], saved = null, sendThrows = null, demo = false }) {
  const calls = { setActiveZero: 0, update: null }
  let store = saved
  const io = {
    readStaker: async () => reads.shift(),
    getBlockNumber: async () => block,
    listGoals: () => goals,
    txOutcome: async () => outcome,
    setActiveZero: async () => { if (sendThrows) throw sendThrows; calls.setActiveZero++; return 'hash1' },
    update: async (args) => { if (sendThrows) throw sendThrows; calls.update = args; return 'hash2' },
    getSaved: () => store,
    saveSwitch: (rec) => { store = rec },
    clearSwitch: () => { store = null },
    now: () => 123,
    sleep: async () => {}, // instant: the retry loop never waits real seconds in tests
    demo,
  }
  return { io, calls, store: () => store }
}

// ---- startSwitch ----

test('startSwitch refuses a target outside the five (nothing sent, nothing saved)', async () => {
  const h = harness({ reads: [st({ active: 10000 })], block: RELEASE })
  const r = await startSwitch({ to: { address: OUTSIDE, name: 'x' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'target')
  assert.equal(h.calls.setActiveZero, 0)
  assert.equal(h.store(), null)
})

test('startSwitch refuses when the stake is not purely active (inactive present)', async () => {
  const h = harness({ reads: [st({ active: 10000, inactive: 500, from: FROM })], block: FROM })
  const r = await startSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'state')
  assert.equal(h.calls.setActiveZero, 0)
})

test('startSwitch refuses with no active stake', async () => {
  const h = harness({ reads: [st({ active: 0, inactive: 10000, from: FROM })], block: RELEASE })
  const r = await startSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(h.calls.setActiveZero, 0)
})

test('startSwitch refuses while a goal is unlocking (blocked state)', async () => {
  const h = harness({ reads: [st({ active: 10000 })], block: RELEASE, goals: [{ status: 'unlocking' }] })
  const r = await startSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'state')
})

test('startSwitch saves the pointer only after the tx lands ok', async () => {
  // idle -> send -> re-read gives inactiveFrom -> save.
  const h = harness({ reads: [st({ active: 10000, delegation: GARUDA }), st({ inactive: 10000, from: FROM, delegation: GARUDA })], block: RELEASE })
  const r = await startSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, true)
  assert.equal(h.calls.setActiveZero, 1)
  assert.equal(h.store().to.address, MINT)
  assert.equal(h.store().from.address, GARUDA)
  assert.equal(h.store().inactiveFrom, FROM)
})

test('startSwitch saves nothing when the tx is refused on chain', async () => {
  const h = harness({ reads: [st({ active: 10000 })], block: RELEASE, outcome: 'refused' })
  const r = await startSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'refused')
  assert.equal(h.store(), null) // dibs.poolSwitch written only after 'ok'
})

test('startSwitch saves nothing when the user cancels', async () => {
  const err = new Error('cancelled'); err.type = 'PERMISSION_DENIED'
  const h = harness({ reads: [st({ active: 10000 })], block: RELEASE, sendThrows: err })
  const r = await startSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'cancelled')
  assert.equal(h.store(), null)
})

// ---- finishSwitch ----

const saved = { from: { address: GARUDA, name: 'Garuda Pool' }, to: { address: MINT, name: 'Mint Pool' }, inactiveFrom: FROM, startedAt: 1 }

test('finishSwitch refuses before the release (never sends step 2 early)', async () => {
  const h = harness({ reads: [st({ inactive: 10000, from: FROM })], block: RELEASE - 1, saved })
  const r = await finishSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'state')
  assert.equal(h.calls.update, null)
  assert.ok(h.store(), 'pointer kept')
})

test('finishSwitch refuses when the stake is not purely inactive (active present)', async () => {
  const h = harness({ reads: [st({ active: 5000, inactive: 5000, from: FROM })], block: RELEASE, saved })
  const r = await finishSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(h.calls.update, null)
})

test('finishSwitch refuses an address not in the list and not in the saved switch', async () => {
  const h = harness({ reads: [st({ inactive: 10000, from: FROM })], block: RELEASE, saved })
  const r = await finishSwitch({ to: { address: OUTSIDE, name: 'x' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'target')
  assert.equal(h.calls.update, null)
})

test('finishSwitch: a refused step 2 keeps the pointer (Ready card stays), nothing cleared', async () => {
  const h = harness({ reads: [st({ inactive: 10000, from: FROM })], block: RELEASE, outcome: 'refused', saved })
  const r = await finishSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'refused')
  assert.ok(h.store(), 'pointer still there after a refused finish')
})

test('finishSwitch: ok clears the pointer once the re-read confirms the new delegation active', async () => {
  const h = harness({ reads: [st({ inactive: 10000, from: FROM }), st({ active: 10000, delegation: MINT })], block: RELEASE, saved })
  const r = await finishSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, true)
  assert.deepEqual(h.calls.update, { newDelegation: MINT, reactivateAllStake: true })
  assert.equal(h.store(), null)
  assert.equal(r.stayed, false)
})

test('finishSwitch "Stay with the old pool" reports stayed true', async () => {
  const h = harness({ reads: [st({ inactive: 10000, from: FROM }), st({ active: 10000, delegation: GARUDA })], block: RELEASE, saved })
  const r = await finishSwitch({ to: { address: GARUDA, name: 'Garuda Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, true)
  assert.equal(r.stayed, true)
  assert.equal(h.store(), null)
})

test('finishSwitch keeps the pointer when the re-read does not confirm', async () => {
  const h = harness({ reads: [st({ inactive: 10000, from: FROM }), st({ inactive: 10000, from: FROM, delegation: GARUDA })], block: RELEASE, saved })
  const r = await finishSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'unconfirmed')
  assert.ok(h.store())
})

test('finishSwitch recovery: no saved switch, target must be a checked pool', async () => {
  const h = harness({ reads: [st({ inactive: 10000, from: FROM }), st({ active: 10000, delegation: MINT })], block: RELEASE, saved: null })
  const r = await finishSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, true)
  assert.equal(h.calls.update.newDelegation, MINT)
})

test('finishSwitch confirms on a later read: a tx not visible on the first read is not a failure', async () => {
  // precheck read, then two reads where step 2 is not visible yet, then the confirming read.
  const h = harness({ reads: [
    st({ inactive: 10000, from: FROM }),
    st({ inactive: 10000, from: FROM, delegation: GARUDA }),
    st({ inactive: 10000, from: FROM, delegation: GARUDA }),
    st({ active: 10000, delegation: MINT }),
  ], block: RELEASE, saved })
  const r = await finishSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, true)
  assert.equal(h.store(), null) // cleared only after it was confirmed
})

test('finishSwitch stays unconfirmed (and keeps the pointer) when step 2 never becomes visible', async () => {
  const reads = [st({ inactive: 10000, from: FROM })]
  for (let i = 0; i < 6; i++) reads.push(st({ inactive: 10000, from: FROM, delegation: GARUDA }))
  const h = harness({ reads, block: RELEASE, saved })
  const r = await finishSwitch({ to: { address: MINT, name: 'Mint Pool' }, address: 'a', io: h.io })
  assert.equal(r.ok, false)
  assert.equal(r.why, 'unconfirmed')
  assert.ok(h.store(), 'pointer kept for the done state to clear on the next load')
})
