// The stake checks while a pool switch is under way: no false gap, no false "unlock finished", earned stays sane, and
// exactly today's results when no switch is on. These prove the "pass the switch state in" rule.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// goals.js / earned.js keep their ledger in localStorage: a Map-backed stand-in for node.
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}

const { stakeGap, stakeGapExact } = await import('./stakeGap.js')
const { settleGoal } = await import('./unlockFlow.js')
const { createGoal, updateGoal, getGoal } = await import('./goals.js')
const { stakeSummary } = await import('./earned.js')

const L = 100_000
const g = (status, nim) => ({ status, deposits: [{ nim }] })
const GOALS = [g('saving', 3200), g('saving', 19501)] // count 22,701
const st = (active, inactive = 0, retired = 0) => ({ balance: active * L, inactiveBalance: inactive * L, retiredBalance: retired * L })
const ADDR = 'NQ00 SW'
const item = { id: 'steam-5', name: 'Steam gift card', detail: '5 USD', usd: 5, faceValue: '5' }
const makeReached = () => {
  const goal = createGoal(ADDR, { item, targetNim: 100, deadline: '2027-01-01' })
  return updateGoal(ADDR, goal.id, { deposits: [{ id: 'd', nim: 100, at: '2026-11-01T00:00:00.000Z' }] })
}

beforeEach(() => store.clear())

test('a switch hides the gap: the whole stake inactive reads no gap, not a 22,701 gap', () => {
  assert.equal(stakeGap({ st: st(0, 22701), goals: GOALS, switching: true }), null)
  assert.equal(stakeGapExact({ st: st(0, 22701), goals: GOALS, switching: true }), null)
})

test('switching false is exactly today: same result as omitting the flag', () => {
  assert.equal(stakeGap({ st: st(13622), goals: GOALS }), stakeGap({ st: st(13622), goals: GOALS, switching: false }))
  assert.equal(stakeGap({ st: st(13622), goals: GOALS, switching: false }), 9079)
})

// The bug this fix closes: during a switch the chain is not 'stake', so a reached saving goal was flipped to unlocking.
test('settleGoal flips a reached saving goal to unlocking during a switch when NOT paused (the old bug)', () => {
  const goal = makeReached()
  settleGoal(ADDR, goal, { state: 'ready' }) // chain shows inactive NIM (a switch), not 'stake'/'pay'
  assert.equal(getGoal(ADDR, goal.id).status, 'unlocking')
})

test('settleGoal paused keeps it saving during a switch, and after the switch (state stake) it stays saving', () => {
  const goal = makeReached()
  settleGoal(ADDR, goal, { state: 'ready' }, { paused: true })
  assert.equal(getGoal(ADDR, goal.id).status, 'saving', 'paused: no flip during the switch')
  // After the switch the whole stake is active again (state 'stake'): a saving goal is never flipped.
  settleGoal(ADDR, getGoal(ADDR, goal.id), { state: 'stake' })
  assert.equal(getGoal(ADDR, goal.id).status, 'saving', 'state stake: still saving')
})

test('settleGoal with no us or no goal is a no-op either way', () => {
  assert.deepEqual(settleGoal(ADDR, null, { state: 'pay' }), { goal: null, outcome: null })
  assert.deepEqual(settleGoal(ADDR, null, { state: 'pay' }, { paused: true }), { goal: null, outcome: null })
})

// Earned must not jump or go negative while the whole stake is inactive on purpose.
test('earned does not go negative during a switch; gap is null', () => {
  makeReached()
  const sum = stakeSummary(st(0, 100), ADDR, { switching: true }) // whole stake inactive
  assert.equal(sum.gap, null)
  assert.ok(sum.earned == null || sum.earned >= 0, `earned should be null or >= 0, got ${sum.earned}`)
})
