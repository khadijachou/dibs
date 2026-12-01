import { test } from 'node:test'
import assert from 'node:assert/strict'
import { switchState, pausedActions, isSwitching, BLOCK_GOAL, BLOCK_OUTSIDE } from './poolSwitch.js'

const L = 100_000
const GARUDA = 'NQ15 HNAH YRVH DFVM YHAG BSXG 0QHK KA0Q XDR7'
const MINT = 'NQ53 M1NT S3JD TAGM CBTK 01PX YD3U B1DE GYHB'
// A staker shape like readStaker returns (luna). delegation is the current pool.
const st = ({ active = 0, inactive = 0, retired = 0, from = 0, delegation = GARUDA } = {}) =>
  ({ balance: active * L, inactiveBalance: inactive * L, retiredBalance: retired * L, inactiveFrom: from || undefined, delegation })
const FROM = 66_000_000
const RELEASE = FROM + 43_200 + 1 // releaseBlockOf(FROM)
const saved = { from: { address: GARUDA, name: 'Garuda Pool' }, to: { address: MINT, name: 'Mint Pool' }, inactiveFrom: FROM, startedAt: 1 }

test('idle: all active, nothing inactive, no saved switch', () => {
  assert.equal(switchState({ st: st({ active: 10000 }), goals: [], saved: null, block: RELEASE }).state, 'idle')
})

test('blocked by a goal unlock', () => {
  const r = switchState({ st: st({ active: 10000 }), goals: [{ status: 'unlocking' }], saved: null, block: RELEASE })
  assert.equal(r.state, 'blocked')
  assert.equal(r.reason, BLOCK_GOAL)
})

test('blocked by an outside unlock: inactive NIM no Dibs unlock explains, with stake still active', () => {
  const r = switchState({ st: st({ active: 10000, inactive: 500, from: FROM }), goals: [{ status: 'saving' }], saved: null, block: FROM })
  assert.equal(r.state, 'blocked')
  assert.equal(r.reason, BLOCK_OUTSIDE)
})

test('blocked by an outside unlock: retired NIM with no saved switch', () => {
  const r = switchState({ st: st({ active: 10000, retired: 500 }), goals: [], saved: null, block: RELEASE })
  assert.equal(r.state, 'blocked')
  assert.equal(r.reason, BLOCK_OUTSIDE)
})

test('moving: saved switch, release not passed', () => {
  const r = switchState({ st: st({ inactive: 10000, from: FROM }), goals: [], saved, block: FROM + 100 })
  assert.equal(r.state, 'moving')
})

test('ready: saved switch, release passed (same block check as the unlock)', () => {
  const r = switchState({ st: st({ inactive: 10000, from: FROM }), goals: [], saved, block: RELEASE })
  assert.equal(r.state, 'ready')
})

test('ready uses the release one block after releaseBlockOf, never earlier', () => {
  const justBefore = switchState({ st: st({ inactive: 10000, from: FROM }), goals: [], saved, block: RELEASE - 1 })
  assert.equal(justBefore.state, 'moving')
  const atRelease = switchState({ st: st({ inactive: 10000, from: FROM }), goals: [], saved, block: RELEASE })
  assert.equal(atRelease.state, 'ready')
})

test('done: saved switch but the chain already shows the new pool, all active', () => {
  const r = switchState({ st: st({ active: 10000, delegation: MINT }), goals: [], saved, block: RELEASE })
  assert.equal(r.state, 'done')
})

test('recovering: nothing saved, whole stake inactive and released, active 0', () => {
  const r = switchState({ st: st({ inactive: 10000, from: FROM }), goals: [], saved: null, block: RELEASE })
  assert.equal(r.state, 'recovering')
})

test('recovering-wait: whole stake inactive but not released yet', () => {
  const r = switchState({ st: st({ inactive: 10000, from: FROM }), goals: [], saved: null, block: FROM + 100 })
  assert.equal(r.state, 'recovering-wait')
})

test('recovering never fires while a goal is unlocking (that is a normal unlock, blocked)', () => {
  const r = switchState({ st: st({ inactive: 10000, from: FROM }), goals: [{ status: 'unlocking' }], saved: null, block: RELEASE })
  assert.equal(r.state, 'blocked')
  assert.equal(r.reason, BLOCK_GOAL)
})

test('a saved switch beats a goal-unlock block (the switch owns the inactive NIM)', () => {
  const r = switchState({ st: st({ inactive: 10000, from: FROM }), goals: [{ status: 'unlocking' }], saved, block: FROM + 100 })
  assert.equal(r.state, 'moving')
})

test('no staker at all is idle', () => {
  assert.equal(switchState({ st: null, goals: [], saved: null, block: RELEASE }).state, 'idle')
})

test('pausedActions: moving, ready, recovering, recovering-wait pause; idle/blocked/done do not', () => {
  for (const s of ['moving', 'ready', 'recovering', 'recovering-wait']) assert.equal(pausedActions(s), true, s)
  for (const s of ['idle', 'blocked', 'done']) assert.equal(pausedActions(s), false, s)
  assert.equal(pausedActions({ state: 'moving' }), true)
  assert.equal(isSwitching('ready'), true)
  assert.equal(isSwitching('idle'), false)
})
